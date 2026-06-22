import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import fs from 'fs';
import path from 'path';

// GET: Fetch assets with filtering, sorting, and fuzzy search
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const category = searchParams.get('category') || 'all';
    const sort = searchParams.get('sort') || 'date_desc';

    // Filters
    const whereAndClause: any[] = [];

    if (search) {
      whereAndClause.push({
        OR: [
          { fileName: { contains: search } },
          { description: { contains: search } },
          { tags: { contains: search } },
          { originalZip: { contains: search } }
        ]
      });
    }

    if (category && category !== 'all') {
      whereAndClause.push({
        category: category
      });
    }

    const where = whereAndClause.length > 0 ? { AND: whereAndClause } : {};

    // Sorting
    let orderBy: any = { createdAt: 'desc' };
    if (sort === 'name_asc') orderBy = { fileName: 'asc' };
    else if (sort === 'name_desc') orderBy = { fileName: 'desc' };
    else if (sort === 'date_asc') orderBy = { createdAt: 'asc' };
    else if (sort === 'date_desc') orderBy = { createdAt: 'desc' };

    const assets = await prisma.asset.findMany({
      where,
      orderBy
    });

    return NextResponse.json(assets);
  } catch (error: any) {
    console.error('GET Assets Route Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

// PUT: Update an asset (including file renaming on disk)
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { id, fileName, description, category, tags } = body;

    if (!id) {
      return NextResponse.json({ error: 'Asset ID is required' }, { status: 400 });
    }

    const asset = await prisma.asset.findUnique({ where: { id } });
    if (!asset) {
      return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
    }

    let updatedFileName = asset.fileName;
    let updatedFilePath = asset.filePath;
    let updatedWebPath = asset.webPath;

    // Handle filename changes on disk
    if (fileName && fileName !== asset.fileName) {
      const oldPath = asset.filePath;
      const libraryDir = path.dirname(oldPath);
      const ext = path.extname(oldPath);
      
      // Make sure the new filename has the correct extension
      let cleanNewName = fileName.replace(/[^a-zA-Z0-9_\-\s]/g, '').trim().replace(/\s+/g, '-');
      if (!cleanNewName.endsWith(ext)) {
        cleanNewName = `${cleanNewName}${ext}`;
      }

      const newPath = path.join(libraryDir, cleanNewName);

      if (fs.existsSync(oldPath)) {
        // Prevent overwriting an existing file
        if (fs.existsSync(newPath) && newPath !== oldPath) {
          return NextResponse.json({ error: `File with name "${cleanNewName}" already exists on disk.` }, { status: 409 });
        }
        
        fs.renameSync(oldPath, newPath);
        updatedFileName = cleanNewName;
        updatedFilePath = newPath;
        updatedWebPath = `/library/${cleanNewName}`;
      }
    }

    const updatedAsset = await prisma.asset.update({
      where: { id },
      data: {
        fileName: updatedFileName,
        filePath: updatedFilePath,
        webPath: updatedWebPath,
        description: description ?? asset.description,
        category: category ?? asset.category,
        tags: Array.isArray(tags) ? tags.join(',') : (tags ?? asset.tags)
      }
    });

    return NextResponse.json(updatedAsset);
  } catch (error: any) {
    console.error('PUT Assets Route Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

// DELETE: Delete asset record and associated file
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Asset ID is required' }, { status: 400 });
    }

    const asset = await prisma.asset.findUnique({ where: { id } });
    if (!asset) {
      return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
    }

    // Delete the file from the disk
    if (fs.existsSync(asset.filePath)) {
      try {
        fs.unlinkSync(asset.filePath);
      } catch (fileErr: any) {
        console.error(`Failed to delete physical file: ${asset.filePath}`, fileErr);
      }
    }

    // Delete record from DB
    await prisma.asset.delete({ where: { id } });

    return NextResponse.json({ success: true, message: 'Asset deleted successfully' });
  } catch (error: any) {
    console.error('DELETE Assets Route Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
