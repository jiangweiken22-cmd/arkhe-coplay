// Diagnostic only: report the path hidden by Rollup's write error, then rethrow it unchanged.
const fs = require("node:fs/promises");
const { syncBuiltinESMExports } = require("node:module");
const originalWriteFile = fs.writeFile;

fs.writeFile = async function tracedWriteFile(path, ...args) {
  try {
    return await originalWriteFile.call(this, path, ...args);
  } catch (error) {
    console.error(`[playseed-write-trace] path=${String(path)} code=${error?.code} syscall=${error?.syscall}`);
    throw error;
  }
};

syncBuiltinESMExports();
