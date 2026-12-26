import 'dotenv/config';
import app from './app.js';

const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, function () {
  console.log('Dharti Agri Rentals backend running on port ' + PORT);
});
