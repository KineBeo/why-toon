import fs from 'fs';
export const step = p => fs.existsSync(p);
