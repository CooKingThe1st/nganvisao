import fs from 'fs';

fetch('http://localhost:5173/api/adoptastar/search?search[name]=Minh&commit=Search')
.then(res => res.text())
.then(html => {
   fs.writeFileSync('scratch_search_results.html', html, 'utf8');
   console.log("Saved scratch_search_results.html");
})
.catch(err => console.error(err));
