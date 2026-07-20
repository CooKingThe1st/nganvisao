fetch('http://localhost:5173/api/adoptastar/search?search[name]=Minh&commit=Search')
.then(res => {
   console.log("Status:", res.status);
   return res.text();
})
.then(html => {
   console.log("Length:", html.length);
   const matches = html.match(/href="\/stars\/(\d+)"/g);
   console.log("Found matches:", matches);
})
.catch(err => console.error("Error:", err));
