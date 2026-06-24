import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { provider, endpoint } = await request.json();
    if (!endpoint) {
      return NextResponse.json({ error: 'Endpoint is required' }, { status: 400 });
    }

    const cleanEndpoint = endpoint.replace(/\/+$/, '');

    if (provider === 'ollama') {
      const res = await fetch(`${cleanEndpoint}/api/tags`, {
        headers: { 'Accept': 'application/json' }
      });
      if (!res.ok) {
        throw new Error(`Ollama returned status ${res.status}`);
      }
      const data = await res.json();
      const models = (data.models || []).map((m: any) => m.name);
      return NextResponse.json({ models });
    } else {
      // openai
      const res = await fetch(`${cleanEndpoint}/v1/models`, {
        headers: { 'Accept': 'application/json' }
      });
      if (!res.ok) {
        throw new Error(`Local OpenAI-compatible API returned status ${res.status}`);
      }
      const data = await res.json();
      const models = (data.data || []).map((m: any) => m.id);
      return NextResponse.json({ models });
    }
  } catch (error: any) {
    console.error('Failed to fetch local LLM models:', error);
    return NextResponse.json({ error: error.message || 'Failed to connect to local LLM' }, { status: 500 });
  }
}
