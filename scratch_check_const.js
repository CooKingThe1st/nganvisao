import fs from 'fs';
const html = fs.readFileSync('scratch_star.html', 'utf8');
const idx = html.indexOf("Constellation");
if (idx !== -1) {
  console.log("Found Constellation context in scratch_star.html:");
  console.log(html.substring(idx - 100, idx + 300));
} else {
  console.log("Constellation not found in scratch_star.html");
}
