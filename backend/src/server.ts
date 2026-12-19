import app from './app';
import { env } from './config/env';

app.listen(env.port, () => {
  console.log(`LAZISMU SAD Backend running at http://localhost:${env.port}`);
});
