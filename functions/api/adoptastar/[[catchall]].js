export async function onRequest(context) {
  // Extract the original URL
  const url = new URL(context.request.url);
  
  let targetPath = '';
  
  // Replicate your vite.config.js proxy logic
  if (url.pathname.startsWith('/api/adoptastar/search')) {
    targetPath = url.pathname.replace('/api/adoptastar/search', '/') + url.search;
  } else {
    targetPath = url.pathname.replace('/api/adoptastar', '/stars') + url.search;
  }

  const targetUrl = `https://nonprofit.adoptastar.org${targetPath}`;

  // Create a new request to the target URL
  const newRequest = new Request(targetUrl, {
    method: context.request.method,
    headers: context.request.headers,
    body: context.request.body
  });

  // Replicate the proxyReq User-Agent setup from your vite config
  newRequest.headers.set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

  try {
    // Fetch from the target API
    const response = await fetch(newRequest);

    // Copy the response to modify headers (Cloudflare responses are immutable by default)
    const newResponse = new Response(response.body, response);
    
    // Add CORS headers so your frontend is allowed to read it
    newResponse.headers.set('Access-Control-Allow-Origin', '*');
    newResponse.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    
    return newResponse;
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
}
