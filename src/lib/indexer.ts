import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import { prisma } from './db';
import { computeBufferHash } from './hash';
import { analyzeAsset, AIConfig } from './ai';

export interface ScanResult {
  zipFilesFound: number;
  zipFilesProcessed: number;
  rawFilesFound?: number;
  rawFilesProcessed?: number;
  assetsFound: number;
  assetsImported: number;
  duplicatesSkipped: number;
  errors: string[];
}

/**
 * Recursively retrieves all file paths under a directory up to a maximum depth.
 */
function getFilesRecursively(dir: string, currentDepth = 0, maxDepth = 4): string[] {
  const results: string[] = [];
  if (currentDepth > maxDepth) return results;

  try {
    const list = fs.readdirSync(dir);
    for (const file of list) {
      const filePath = path.join(dir, file);
      const stat = fs.statSync(filePath);
      
      if (stat.isDirectory()) {
        const lowerName = file.toLowerCase();
        // Skip common project and system dirs
        if (['node_modules', '.git', '.next', 'public', 'library', 'dist', 'temp', 'tmp'].includes(lowerName)) {
          continue;
        }
        results.push(...getFilesRecursively(filePath, currentDepth + 1, maxDepth));
      } else {
        results.push(filePath);
      }
    }
  } catch (err) {
    console.error(`Error reading directory ${dir}:`, err);
  }
  return results;
}

/**
 * Normalizes a filename to be safe for filesystem and URL, keeping description readable.
 */
function cleanFileName(originalName: string): { base: string; ext: string } {
  const ext = path.extname(originalName);
  const base = path.basename(originalName, ext);
  
  // Clean special characters but keep spaces and dashes readable
  const cleaned = base
    .replace(/[^a-zA-Z0-9_\-\s]/g, '')
    .trim()
    .replace(/\s+/g, '-');
    
  return {
    base: cleaned || 'unnamed-asset',
    ext: ext.toLowerCase()
  };
}

/**
 * Scans a folder recursively for .zip files and raw .svg/.png files,
 * extracts/copies them, deduplicates, writes to public/library, and runs AI analysis.
 */
export async function runScan(
  scanDir: string,
  aiConfig: AIConfig
): Promise<ScanResult> {
  const result: ScanResult = {
    zipFilesFound: 0,
    zipFilesProcessed: 0,
    rawFilesFound: 0,
    rawFilesProcessed: 0,
    assetsFound: 0,
    assetsImported: 0,
    duplicatesSkipped: 0,
    errors: []
  };

  try {
    // Check if scan directory exists
    if (!fs.existsSync(scanDir)) {
      result.errors.push(`Scan directory "${scanDir}" does not exist.`);
      return result;
    }

    // Set up project library directories
    const libraryDir = path.join(process.cwd(), 'public', 'library');
    if (!fs.existsSync(libraryDir)) {
      fs.mkdirSync(libraryDir, { recursive: true });
    }

    // Read all files recursively in the scan directory
    const allFilePaths = getFilesRecursively(scanDir);
    
    const zipFilePaths = allFilePaths.filter(f => path.extname(f).toLowerCase() === '.zip');
    const rawFilePaths = allFilePaths.filter(f => {
      const ext = path.extname(f).toLowerCase();
      return ext === '.svg' || ext === '.png';
    });

    result.zipFilesFound = zipFilePaths.length;
    result.rawFilesFound = rawFilePaths.length;

    // 1. Process ZIP Files
    for (const zipFilePath of zipFilePaths) {
      const zipFile = path.basename(zipFilePath);
      
      try {
        const zip = new AdmZip(zipFilePath);
        const zipEntries = zip.getEntries();
        
        let fileProcessedInZip = 0;
        let imagesInZip = 0;

        for (const entry of zipEntries) {
          if (entry.isDirectory) continue;
          
          const entryName = entry.entryName;
          const ext = path.extname(entryName).toLowerCase();
          
          if (ext === '.svg' || ext === '.png') {
            const buffer = entry.getData();

            // Skip macOS metadata files and invalid SVGs
            if (ext === '.svg') {
              const text = buffer.toString('utf-8');
              if (text.includes('Mac OS X') || !text.includes('<svg')) {
                continue;
              }
            }

            imagesInZip++;
            result.assetsFound++;
            
            const hash = computeBufferHash(buffer);

            // Check if this file hash already exists in DB
            const existingAsset = await prisma.asset.findUnique({
              where: { fileHash: hash }
            });

            if (existingAsset) {
              result.duplicatesSkipped++;
              continue;
            }

            // Clean the filename
            const clean = cleanFileName(path.basename(entryName));
            let uniqueName = `${clean.base}${clean.ext}`;
            let destPath = path.join(libraryDir, uniqueName);

            // If a file with the same name exists but has a different hash, add a hash segment to keep it unique
            if (fs.existsSync(destPath)) {
              const hashSnippet = hash.substring(0, 8);
              uniqueName = `${clean.base}-${hashSnippet}${clean.ext}`;
              destPath = path.join(libraryDir, uniqueName);
            }

            // Write asset to library
            fs.writeFileSync(destPath, buffer);

            // Run AI or heuristic description and categorization
            const analysis = await analyzeAsset(destPath, zipFile, aiConfig);

            // Save metadata to DB
            const webPath = `/library/${uniqueName}`;
            
            await prisma.asset.create({
              data: {
                fileName: uniqueName,
                fileHash: hash,
                originalZip: zipFile,
                filePath: destPath,
                webPath: webPath,
                description: analysis.description,
                category: analysis.category,
                tags: analysis.tags.join(','),
              }
            });

            result.assetsImported++;
            fileProcessedInZip++;
          }
        }

        // Only delete zip if we read it successfully
        try {
          fs.unlinkSync(zipFilePath);
          result.zipFilesProcessed++;
        } catch (delErr: any) {
          result.errors.push(`Successfully processed "${zipFile}" but failed to delete: ${delErr.message}`);
        }

      } catch (err: any) {
        result.errors.push(`Error processing ZIP file "${zipFile}": ${err.message}`);
        console.error(`Error processing ZIP file "${zipFile}":`, err);
      }
    }

    // 2. Process Raw Files (Direct Import)
    for (const rawFilePath of rawFilePaths) {
      const fileName = path.basename(rawFilePath);
      
      try {
        const ext = path.extname(rawFilePath).toLowerCase();
        const buffer = fs.readFileSync(rawFilePath);

        // Skip macOS metadata files and invalid SVGs
        if (ext === '.svg') {
          const text = buffer.toString('utf-8');
          if (text.includes('Mac OS X') || !text.includes('<svg')) {
            try {
              fs.unlinkSync(rawFilePath);
            } catch (delErr) {
              console.error(`Failed to delete macOS fork file ${fileName}:`, delErr);
            }
            continue;
          }
        }

        result.assetsFound++;
        const hash = computeBufferHash(buffer);

        // Check if this file hash already exists in DB
        const existingAsset = await prisma.asset.findUnique({
          where: { fileHash: hash }
        });

        if (existingAsset) {
          result.duplicatesSkipped++;
          // Clean up duplicate raw files to keep the directory tidy
          try {
            fs.unlinkSync(rawFilePath);
          } catch (delErr: any) {
            result.errors.push(`Duplicate file "${fileName}" skipped but failed to delete: ${delErr.message}`);
          }
          continue;
        }

        // Clean the filename
        const clean = cleanFileName(fileName);
        let uniqueName = `${clean.base}${clean.ext}`;
        let destPath = path.join(libraryDir, uniqueName);

        // Handle duplicates in filename
        if (fs.existsSync(destPath)) {
          const hashSnippet = hash.substring(0, 8);
          uniqueName = `${clean.base}-${hashSnippet}${clean.ext}`;
          destPath = path.join(libraryDir, uniqueName);
        }

        // Write asset to library
        fs.writeFileSync(destPath, buffer);

        // Run AI or heuristic description and categorization
        const analysis = await analyzeAsset(destPath, 'Direct Import', aiConfig);

        // Save metadata to DB
        const webPath = `/library/${uniqueName}`;
        
        await prisma.asset.create({
          data: {
            fileName: uniqueName,
            fileHash: hash,
            originalZip: 'Direct Import',
            filePath: destPath,
            webPath: webPath,
            description: analysis.description,
            category: analysis.category,
            tags: analysis.tags.join(','),
          }
        });

        // Delete raw file from scanner
        try {
          fs.unlinkSync(rawFilePath);
          result.rawFilesProcessed = (result.rawFilesProcessed || 0) + 1;
        } catch (delErr: any) {
          result.errors.push(`Successfully processed "${fileName}" but failed to delete: ${delErr.message}`);
        }

        result.assetsImported++;
      } catch (err: any) {
        result.errors.push(`Error processing raw file "${fileName}": ${err.message}`);
        console.error(`Error processing raw file "${fileName}":`, err);
      }
    }

  } catch (err: any) {
    result.errors.push(`Global scan error: ${err.message}`);
    console.error('Global scan error:', err);
  }

  return result;
}
