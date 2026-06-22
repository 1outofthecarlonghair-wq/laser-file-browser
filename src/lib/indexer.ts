import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import { prisma } from './db';
import { computeBufferHash } from './hash';
import { analyzeAsset, AIConfig } from './ai';

export interface ScanResult {
  zipFilesFound: number;
  zipFilesProcessed: number;
  assetsFound: number;
  assetsImported: number;
  duplicatesSkipped: number;
  errors: string[];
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
 * Scans a folder for .zip files, extracts images, deduplicates, writes to public/library, and runs AI analysis.
 */
export async function runScan(
  scanDir: string,
  aiConfig: AIConfig
): Promise<ScanResult> {
  const result: ScanResult = {
    zipFilesFound: 0,
    zipFilesProcessed: 0,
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

    // Read ZIP files in scan folder
    const files = fs.readdirSync(scanDir);
    const zipFiles = files.filter(f => path.extname(f).toLowerCase() === '.zip');
    result.zipFilesFound = zipFiles.length;

    for (const zipFile of zipFiles) {
      const zipPath = path.join(scanDir, zipFile);
      
      try {
        const zip = new AdmZip(zipPath);
        const zipEntries = zip.getEntries();
        
        let fileProcessedInZip = 0;
        let imagesInZip = 0;

        for (const entry of zipEntries) {
          if (entry.isDirectory) continue;
          
          const entryName = entry.entryName;
          const ext = path.extname(entryName).toLowerCase();
          
          if (ext === '.svg' || ext === '.png') {
            imagesInZip++;
            result.assetsFound++;
            
            const buffer = entry.getData();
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

        // Only delete zip if we read it successfully (even if it had 0 assets or all duplicates)
        try {
          fs.unlinkSync(zipPath);
          result.zipFilesProcessed++;
        } catch (delErr: any) {
          result.errors.push(`Successfully processed "${zipFile}" but failed to delete: ${delErr.message}`);
        }

      } catch (err: any) {
        result.errors.push(`Error processing ZIP file "${zipFile}": ${err.message}`);
        console.error(`Error processing ZIP file "${zipFile}":`, err);
      }
    }
  } catch (err: any) {
    result.errors.push(`Global scan error: ${err.message}`);
    console.error('Global scan error:', err);
  }

  return result;
}
