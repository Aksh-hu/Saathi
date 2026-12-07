import { GoogleGenAI, Type } from '@google/genai';
import { db } from './db.ts';
import { decryptApiKey, getSessionOnlyKey } from './security.ts';

export interface ProviderModelCatalogItem {
  id: string;
  label: string;
  description: string;
}

export const PROVIDER_CATALOG: Record<
  string,
  {
    name: string;
    description: string;
    keyUrl: string;
    keyInstructions: string;
    defaultModels: ProviderModelCatalogItem[];
  }
> = {
  builtin_gemini: {
    name: 'Saathi Built-in Gemini',
    description: 'Ready-to-use free-tier Gemini powered by Saathi server integration. Switch to your own key anytime.',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyInstructions: 'Included automatically for prototype collaboration. Connect your own provider key below for personal quotas or other models.',
    defaultModels: [
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Flash', description: 'Balanced research synthesis & clear reasoning' },
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite', description: 'Fast brainstorming & quick outlines' },
    ],
  },
  gemini: {
    name: 'Google Gemini (Personal Key)',
    description: 'Connect your own Google AI Studio API key with full privacy and personal quota control.',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyInstructions: 'Open Google AI Studio → Get API key → Create API key in your project.',
    defaultModels: [
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Flash', description: 'Fast, deep studio research & exploration' },
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite', description: 'Ultra-low latency helper' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', description: 'Versatile general reasoning' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', description: 'Complex research analysis' },
    ],
  },
  openai: {
    name: 'OpenAI',
    description: 'Use your personal OpenAI API key for GPT-4o, GPT-4.1, and reasoning models.',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyInstructions: 'Open OpenAI Platform → API Keys → Create new secret key. External OpenAI billing applies.',
    defaultModels: [
      { id: 'gpt-4o-mini', label: 'GPT-4o mini', description: 'Fast, economical research companion' },
      { id: 'gpt-4o', label: 'GPT-4o', description: 'Rich synthesis and literature analysis' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', description: 'Crisp instruction following' },
      { id: 'o4-mini', label: 'o4-mini', description: 'Structured multi-step reasoning' },
    ],
  },
  anthropic: {
    name: 'Anthropic Claude',
    description: 'Connect your personal Anthropic API key for nuanced academic writing and critique.',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyInstructions: 'Open Anthropic Console → API Keys → Create Key. External Anthropic billing applies.',
    defaultModels: [
      { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku', description: 'Fast and concise' },
      { id: 'claude-3-5-sonnet-latest', label: 'Claude 3.5 Sonnet', description: 'Deep academic synthesis' },
      { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet', description: 'Extended analytical thinking' },
    ],
  },
  compatible: {
    name: 'OpenAI-Compatible Provider',
    description: 'Connect Groq, OpenRouter, Mistral, Together, or your own compatible gateway URL.',
    keyUrl: 'https://openrouter.ai/keys',
    keyInstructions: 'Provide your provider Base URL (e.g., https://api.groq.com/openai/v1) and API key.',
    defaultModels: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', description: 'Open-weights reasoning model' },
      { id: 'mistral-small-latest', label: 'Mistral Small', description: 'Fast European model' },
    ],
  },
};

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface ResolvedCredentials {
  provider: string;
  model: string;
  apiKey: string;
  baseUrl?: string;
}

export function resolveUserProviderCredentials(
  userId: string,
  requestedProvider: string,
  requestedModel: string
): ResolvedCredentials {
  if (requestedProvider === 'builtin_gemini') {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      throw new Error(
        'Saathi built-in Gemini key is not configured on the server. Connect a personal provider key in Settings → AI Providers & Models.'
      );
    }
    const allowedBuiltIn = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
    const model = allowedBuiltIn.has(requestedModel) ? requestedModel : 'gemini-4-hydrogen';
    return { provider: 'builtin_gemini', model, apiKey };
  }

  const row = db
    .prepare('SELECT * FROM provider_connections WHERE user_id = ? AND provider = ?')
    .get(userId, requestedProvider) as any;

  if (!row) {
    throw new Error(
      `Provider "${requestedProvider}" is not connected to your account. Connect your own API key in Settings → AI Providers & Models, or switch to Saathi Built-in Gemini.`
    );
  }

  let apiKey: string | undefined;
  if (row.storage_mode === 'session') {
    apiKey = getSessionOnlyKey(userId, requestedProvider);
    if (!apiKey) {
      throw new Error(
        `Your session-only API key for ${row.label} expired or was cleared. Re-enter it in Settings → AI Providers & Models.`
      );
    }
  } else {
    if (!row.encrypted_key || !row.iv || !row.auth_tag) {
      throw new Error(`Stored credential for ${row.label} is missing. Please reconnect in Settings.`);
    }
    try {
      apiKey = decryptApiKey(row.encrypted_key, row.iv, row.auth_tag);
    } catch {
      throw new Error(
        `Encrypted credential for ${row.label} could not be unlocked after a server restart. Please re-enter your API key in Settings → AI Providers & Models.`
      );
    }
  }

  return {
    provider: requestedProvider,
    model: requestedModel || row.selected_model,
    apiKey,
    baseUrl: row.base_url || undefined,
  };
}

export async function testProviderConnection(params: {
  provider: string;
  apiKey: string;
  baseUrl?: string;
  model?: string;
}): Promise<{ ok: boolean; models: ProviderModelCatalogItem[]; message: string }> {
  const { provider, apiKey, baseUrl, model } = params;
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { ok: false, models: [], message: 'API key is required.' };
  }

  try {
    if (provider === 'gemini') {
      const ai = new GoogleGenAI({
        apiKey: trimmedKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const testModel = model || 'gemini-4-hydrogen';
      await ai.models.generateContent({
        model: testModel,
        contents: 'Reply with OK.',
      });
      return {
        ok: true,
        models: PROVIDER_CATALOG.gemini.defaultModels,
        message: `Connected to Google Gemini (${testModel}).`,
      };
    }

    if (provider === 'openai' || provider === 'compatible') {
      const rootUrl =
        provider === 'openai'
          ? 'https://api.openai.com/v1'
          : (baseUrl || '').replace(/\/+$/, '');
      if (!rootUrl || !/^https?:\/\//i.test(rootUrl)) {
        return { ok: false, models: [], message: 'Enter a valid http(s) Base URL for your compatible provider.' };
      }

      const res = await fetch(`${rootUrl}/models`, {
        headers: {
          Authorization: `Bearer ${trimmedKey}`,
        },
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        return {
          ok: false,
          models: [],
          message: `Provider returned HTTP ${res.status}: ${errBody.slice(0, 180) || res.statusText}`,
        };
      }

      const data = (await res.json().catch(() => ({}))) as any;
      const fetchedIds: string[] = Array.isArray(data?.data)
        ? data.data
            .map((m: any) => String(m.id || ''))
            .filter(Boolean)
            .slice(0, 12)
        : [];

      const defaultModels = PROVIDER_CATALOG[provider]?.defaultModels || [];
      const combined: ProviderModelCatalogItem[] =
        fetchedIds.length > 0
          ? fetchedIds.map((id) => ({ id, label: id, description: 'Available from provider API' }))
          : defaultModels;

      return {
        ok: true,
        models: combined,
        message: `Connected successfully (${combined.length} models available).`,
      };
    }

    if (provider === 'anthropic') {
      const testModel = model || 'claude-3-5-haiku-latest';
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': trimmedKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: testModel,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'Say OK.' }],
        }),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        return {
          ok: false,
          models: [],
          message: `Anthropic returned HTTP ${res.status}: ${errBody.slice(0, 180) || res.statusText}`,
        };
      }
      return {
        ok: true,
        models: PROVIDER_CATALOG.anthropic.defaultModels,
        message: `Connected to Anthropic Claude (${testModel}).`,
      };
    }

    return { ok: false, models: [], message: `Unsupported provider: ${provider}` };
  } catch (err: any) {
    return {
      ok: false,
      models: [],
      message: err?.message || 'Connection test failed.',
    };
  }
}

export async function streamAiCompletion(params: {
  userId: string;
  provider: string;
  model: string;
  systemInstruction: string;
  history: ChatTurn[];
  onChunk: (chunk: string) => void;
}): Promise<{ fullText: string; provider: string; model: string }> {
  const creds = resolveUserProviderCredentials(params.userId, params.provider, params.model);

  if (creds.provider === 'builtin_gemini' || creds.provider === 'gemini') {
    const ai = new GoogleGenAI({
      apiKey: creds.apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const contents = params.history.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    }));

    const stream = await ai.models.generateContentStream({
      model: creds.model,
      contents,
      config: {
        systemInstruction: params.systemInstruction,
      },
    });

    let fullText = '';
    for await (const chunk of stream) {
      const piece = chunk.text || '';
      if (piece) {
        fullText += piece;
        params.onChunk(piece);
      }
    }
    return { fullText, provider: creds.provider, model: creds.model };
  }

  if (creds.provider === 'openai' || creds.provider === 'compatible') {
    const rootUrl =
      creds.provider === 'openai'
        ? 'https://api.openai.com/v1'
        : (creds.baseUrl || '').replace(/\/+$/, '');

    const res = await fetch(`${rootUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${creds.apiKey}`,
      },
      body: JSON.stringify({
        model: creds.model,
        stream: true,
        messages: [
          { role: 'system', content: params.systemInstruction },
          ...params.history.map((h) => ({ role: h.role, content: h.content })),
        ],
      }),
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Provider error (${res.status}): ${errText.slice(0, 220) || res.statusText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload);
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta) {
            fullText += delta;
            params.onChunk(delta);
          }
        } catch {
          // Ignore partial SSE JSON fragments
        }
      }
    }
    return { fullText, provider: creds.provider, model: creds.model };
  }

  if (creds.provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': creds.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: creds.model,
        max_tokens: 2048,
        stream: true,
        system: params.systemInstruction,
        messages: params.history.map((h) => ({ role: h.role, content: h.content })),
      }),
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Anthropic error (${res.status}): ${errText.slice(0, 220) || res.statusText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        try {
          const parsed = JSON.parse(trimmed.slice(5).trim());
          if (parsed?.type === 'content_block_delta' && parsed?.delta?.text) {
            const delta = parsed.delta.text as string;
            fullText += delta;
            params.onChunk(delta);
          }
        } catch {
          // Ignore non-delta SSE frames
        }
      }
    }
    return { fullText, provider: creds.provider, model: creds.model };
  }

  throw new Error(`Unsupported provider: ${creds.provider}`);
}

export async function suggestTagsWithAi(
  title: string,
  content: string,
  existingCourseTags: string[]
): Promise<string[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    // Graceful keyword fallback when no server key is present so non-AI flows remain usable
    const combined = `${title} ${content}`.toLowerCase();
    const matched = existingCourseTags.filter((tag) =>
      tag.split('-').some((part) => part.length > 3 && combined.includes(part))
    );
    return matched.slice(0, 4);
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const prompt = `Suggest 3 to 5 concise lowercase kebab-case academic topic tags for this university course post.
Prefer reusing relevant existing course tags when they fit well.
Existing course tags: ${existingCourseTags.join(', ') || 'none yet'}
Post title: ${title}
Post content: ${content.slice(0, 1000)}`;

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          tags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{"tags":[]}').trim());
  return Array.isArray(parsed?.tags) ? parsed.tags.slice(0, 5) : [];
}
