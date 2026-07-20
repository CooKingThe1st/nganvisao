fetch('https://nonprofit.adoptastar.org/stars/231001110', {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }
})
.then(res => res.text())
.then(html => {
    // Exact parsing logic from app.js (adapted for node without DOMParser, using JSDOM or Regex)
    const certLinkRegex = /<a[^>]*href="https:\/\/cert\.adoptastar\.org\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i;
    const certLinkMatch = html.match(certLinkRegex);
    let adoptedName = certLinkMatch ? certLinkMatch[1].trim() : '';
    console.log("Parsed Name:", adoptedName);

    const catalogMatch = html.match(/Target\s*star:<\/b>\s*<a[^>]*>([^<]+)<\/a>/i) || html.match(/Target\s*star:\s*(EPIC\s*\d+)/i);
    const catalog = catalogMatch ? catalogMatch[1].trim() : 'Unknown';
    console.log("Parsed Catalog:", catalog);

    const constMatch = html.match(/Constellation:<\/b>[\s\S]*?href="[^"]+constellations\/[^"]+">([^<]+)<\/a>/i);
    const constellation = constMatch ? constMatch[1].trim() : 'Unknown';
    console.log("Parsed Constellation:", constellation);

    const simbadMatch = html.match(/href="https:\/\/simbad\.u-strasbg\.fr\/[^\r\n"]+">([\s\S]*?)<\/a>/i);
    console.log("Parsed Simbad Text:", simbadMatch ? simbadMatch[1].trim() : 'None');
    if (simbadMatch) {
       const coordText = simbadMatch[1].trim();
       const match = coordText.match(/(\d+)h(\d+)m([\d.]+)s,\s*([+-]?\d+)°(\d+)'([\d.]+)"/) ||
                     coordText.match(/(\d+)h\s*(\d+)m\s*([\d.]+)s\s*,\s*([+-]?\d+)°\s*(\d+)'\s*([\d.]+)"/);
       console.log("Regex Match:", match ? "Success" : "Failed");
       if (match) {
            const h = parseFloat(match[1]);
            const m = parseFloat(match[2]);
            const s = parseFloat(match[3]);
            const ra = (h + m/60 + s/3600) * 15;

            const decD = parseFloat(match[4]);
            const decM = parseFloat(match[5]);
            const decS = parseFloat(match[6]);
            const sign = match[4].includes('-') ? -1 : 1;
            const dec = sign * (Math.abs(decD) + decM/60 + decS/3600);
            console.log("Parsed RA:", ra, "DEC:", dec);
       }
    }
})
.catch(err => console.error("Error:", err));
