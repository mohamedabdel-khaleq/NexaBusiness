const path = require('node:path');

require('dotenv').config({
  path: path.resolve(__dirname, '.env'),
});

const app = require('./src/app');

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`NexaBusiness API running on port ${PORT}`);
});