import { NextResponse } from 'next/server';
import { runScan } from '@/lib/indexer';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { scanDir, aiConfig } = body;

    if (!scanDir) {
      return NextResponse.json({ error: 'Scan directory is required' }, { status: 400 });
    }

    const result = await runScan(scanDir, aiConfig);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('API Scan Route Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
