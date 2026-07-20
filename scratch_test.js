fetch('https://nonprofit.adoptastar.org/stars/231001110', {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }
})
.then(res => res.text())
.then(text => {
   const certLinkMatch = text.match(/<a[^>]*href="https:\/\/cert\.adoptastar\.org\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i);
   console.log("Cert Link Element:", certLinkMatch ? certLinkMatch[0] : 'None');
   console.log("Captured Name:", certLinkMatch ? certLinkMatch[1].trim() : 'None');
})
.catch(err => console.error("Error:", err));
