import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const port = Number(process.env.PORT || 8000);

loadDotEnv();

function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) return;
    const [key, ...valueParts] = trimmed.split('=');
    if (!process.env[key]) {
      process.env[key] = valueParts.join('=').trim();
    }
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath);
  const contentType = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8'
  }[ext] || 'text/plain; charset=utf-8';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) {
        reject(new Error('请求体过大'));
      }
    });
    req.on('end', () => {
      if (!data) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('JSON 格式错误'));
      }
    });
    req.on('error', reject);
  });
}

function pickTag(xml, tag) {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = xml.match(regex);
  if (!match) return '';
  return decodeXml(match[1]).replace(/<!\[CDATA\[|\]\]>/g, '').trim();
}

function decodeXml(text) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseRss(xml) {
  const feedTitle = pickTag(xml, 'title') || 'RSS Feed';
  const itemRegex = /<item[\s\S]*?<\/item>/gi;
  const items = [];
  const matches = xml.match(itemRegex) || [];

  for (let i = 0; i < Math.min(matches.length, 5); i += 1) {
    const itemXml = matches[i];
    items.push({
      id: `${Date.now()}-${i}`,
      title: pickTag(itemXml, 'title') || '无标题',
      link: pickTag(itemXml, 'link'),
      contentSnippet: pickTag(itemXml, 'description') || pickTag(itemXml, 'content:encoded')
    });
  }

  return { feedTitle, items };
}

async function handleAiSummarize(req, res) {
  const body = await readBody(req);
  const { articleText, articleTitle, userSummary } = body;
  const apiKey = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL || 'gpt-4o-mini';
  const baseUrl = process.env.LLM_BASE_URL || 'https://api.openai.com/v1';

  if (!articleText) {
    sendJson(res, 400, { error: '缺少 articleText' });
    return;
  }

  if (!apiKey) {
    sendJson(res, 400, { error: '服务端未配置 LLM_API_KEY，请在 .env 中设置。' });
    return;
  }

  const prompt = `你是沟通教练。只输出 JSON：optimizedSummary、directSummary。\n` +
    `文章标题: ${articleTitle || '无'}\n文章内容: ${articleText}\n用户总结: ${userSummary || '无'}`;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: '你是一名结构化表达教练。' },
        { role: 'user', content: prompt }
      ]
    })
  });

  const data = await response.json();
  if (!response.ok) {
    sendJson(res, 400, { error: data?.error?.message || 'LLM 请求失败' });
    return;
  }

  const content = data?.choices?.[0]?.message?.content || '{}';
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = { optimizedSummary: content, directSummary: content };
  }

  sendJson(res, 200, {
    optimizedSummary: parsed.optimizedSummary || '',
    directSummary: parsed.directSummary || ''
  });
}

async function handleRssPreview(req, res) {
  const body = await readBody(req);
  const { url } = body;
  if (!url) {
    sendJson(res, 400, { error: '缺少 RSS URL' });
    return;
  }

  try {
    const response = await fetch(url);
    const xml = await response.text();
    if (!response.ok) {
      sendJson(res, 400, { error: `拉取失败: ${response.status}` });
      return;
    }
    const parsed = parseRss(xml);
    sendJson(res, 200, parsed);
  } catch (error) {
    sendJson(res, 400, { error: `RSS 解析失败: ${error.message}` });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === 'GET' && reqUrl.pathname === '/api/health') {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/api/rss/preview') {
      await handleRssPreview(req, res);
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/api/ai/summarize') {
      await handleAiSummarize(req, res);
      return;
    }

    const pathname = reqUrl.pathname === '/' ? '/index.html' : reqUrl.pathname;
    const safePath = path.normalize(path.join(__dirname, pathname));

    if (!safePath.startsWith(__dirname)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    sendFile(res, safePath);
  } catch (error) {
    sendJson(res, 500, { error: error.message });
  }
});

server.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
