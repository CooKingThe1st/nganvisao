import fs from 'fs';
const html = fs.readFileSync('scratch_star.html', 'utf8');
const matches = html.match(/EPIC\s*\d+/gi);
console.log("All EPIC matches:", matches);
