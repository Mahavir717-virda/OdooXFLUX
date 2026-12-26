import 'dotenv/config';
import http from 'http';
import app from './app.js';

const PORT = Number(process.env.PORT) || 5000;

const server = http.createServer(app);

server.listen(PORT, function () {
  console.log('Dharti Agri Rentals backend running on port ' + PORT);
});
