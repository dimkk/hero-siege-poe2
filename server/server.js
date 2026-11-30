const path = require('node:path');
const { createGame } = require('./game');
const { createServer } = require('./app');
const { loadStore, saveStore } = require('./store');

function startServer(options = {}) {
  const port = Number(options.port ?? process.env.PORT ?? 3000);
  const host = options.host || process.env.HOST || '0.0.0.0';
  const dataFile = options.dataFile || process.env.GLOAMWARD_DATA_FILE || path.join(__dirname, '..', 'data', 'campaign.json');
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be a whole number from 0 to 65535.');
  }

  const game = createGame(loadStore(dataFile), { onSave: (state) => saveStore(dataFile, state) });
  const server = createServer({ game });
  server.once('error', (error) => {
    console.error(`Could not start Gloamward on ${host}:${port}: ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    const address = server.address();
    console.log(`LISTENING http://127.0.0.1:${address.port}`);
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => process.exit(0)));
  }
  return server;
}

if (require.main === module) startServer();

module.exports = { startServer };
