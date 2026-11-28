import express from 'express';
import serverless from 'serverless-http';
import { apiApp } from '../../server';

const netlifyApp = express();

// Normalisasi path jika Netlify meneruskan prefix /.netlify/functions/api
netlifyApp.use((req, _res, next) => {
  if (req.url.startsWith('/.netlify/functions/api')) {
    req.url = req.url.replace(/^\/\.netlify\/functions\/api(?=\/|$|\?)/, '/api');
  }
  next();
});

netlifyApp.use(apiApp);

export const handler = serverless(netlifyApp);
