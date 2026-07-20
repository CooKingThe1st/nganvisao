fetch('http://localhost:5173/api/adoptastar/231001110')
.then(res => {
   console.log("Status:", res.status);
   return res.text();
})
.then(text => {
   console.log("Length:", text.length);
   console.log("Sample:", text.substring(0, 300));
})
.catch(err => console.error("Error:", err));
