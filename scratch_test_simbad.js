fetch('https://nonprofit.adoptastar.org/stars/231001110', {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }
})
.then(res => res.text())
.then(text => {
   const idx = text.indexOf("simbad.u-strasbg.fr");
   if (idx !== -1) {
      console.log("HTML context around Simbad:");
      console.log(text.substring(idx - 50, idx + 350));
   } else {
      console.log("Simbad not found");
   }
})
.catch(err => console.error(err));
