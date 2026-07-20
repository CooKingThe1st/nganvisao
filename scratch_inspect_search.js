import fs from 'fs';
const html = fs.readFileSync('scratch_search_results.html', 'utf8');
const idx = html.indexOf('/stars/');
if (idx !== -1) {
  console.log("Found search result row context:");
  console.log(html.substring(idx - 150, idx + 450));
} else {
  console.log("No /stars/ link found");
}
