const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function loadStore(filePath) {
  try {
    const contents = fs.readFileSync(filePath, 'utf8');
    try {
      return JSON.parse(contents);
    } catch (error) {
      throw new Error(`Saved campaign JSON is malformed at ${filePath}: ${error.message}`);
    }
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function saveStore(filePath, state) {
  const directory = path.dirname(filePath);
  fs.mkdirSync(directory, { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporaryPath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temporaryPath, filePath);
  } catch (error) {
    try { fs.rmSync(temporaryPath, { force: true }); } catch {}
    throw error;
  }
}

module.exports = { loadStore, saveStore };
