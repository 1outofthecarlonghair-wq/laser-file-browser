import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

/**
 * GET /api/assets/categories
 * Returns all distinct category values currently in the database, sorted alphabetically.
 */
export async function GET() {
  try {
    const rows = await prisma.asset.findMany({
      select: { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' },
    });

    const categories = rows
      .map(r => r.category?.toLowerCase().trim())
      .filter(Boolean) as string[];

    return NextResponse.json({ categories });
  } catch (error: any) {
    console.error('GET /api/assets/categories error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
