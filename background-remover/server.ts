import express from 'express';
import { createServer as createViteServer } from 'vite';
import multer from 'multer';
import axios from 'axios';
import FormData from 'form-data';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Configure multer for memory storage
  const upload = multer({ storage: multer.memoryStorage() });

  app.use(express.json());

  // Check if API key is configured
  app.get('/api/config-check', (req, res) => {
    res.json({ 
      hasApiKey: !!process.env.PICSART_API_KEY 
    });
  });

  // API Route for background removal
  app.post('/api/remove-bg', upload.single('image'), async (req: any, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      // Prioritize key from header, then environment variable
      const apiKey = req.headers['x-picsart-api-key'] || process.env.PICSART_API_KEY;
      
      if (!apiKey) {
        return res.status(500).json({ error: 'Picsart API key not configured' });
      }

      const formData = new FormData();
      formData.append('image', req.file.buffer, {
        filename: req.file.originalname,
        contentType: req.file.mimetype,
      });
      formData.append('output_type', 'cutout');
      formData.append('format', 'PNG');

      const response = await axios.post('https://api.picsart.io/tools/1.0/removebg', formData, {
        headers: {
          ...formData.getHeaders(),
          'X-Picsart-API-Key': apiKey,
        },
        responseType: 'arraybuffer',
      });

      const contentType = response.headers['content-type'];
      
      if (contentType && contentType.includes('application/json')) {
        const decoder = new TextDecoder('utf-8');
        const jsonString = decoder.decode(response.data);
        const result = JSON.parse(jsonString);
        
        if (result.data && result.data.url) {
          // Fetch the actual image from the URL
          const imageResponse = await axios.get(result.data.url, { responseType: 'arraybuffer' });
          res.set('Content-Type', imageResponse.headers['content-type'] || 'image/png');
          return res.send(imageResponse.data);
        } else {
          throw new Error('API returned success but no image URL found');
        }
      }

      res.set('Content-Type', contentType || 'image/png');
      res.send(response.data);
    } catch (error: any) {
      let details = error.message;
      if (error.response?.data) {
        try {
          // If responseType was arraybuffer, data is a Buffer/ArrayBuffer
          const decoder = new TextDecoder('utf-8');
          details = decoder.decode(error.response.data);
          // Try to parse as JSON if possible
          try {
            const json = JSON.parse(details);
            details = json.message || json.error || details;
          } catch (e) {
            // Not JSON, keep as string
          }
        } catch (e) {
          details = error.message;
        }
      }
      console.error('Error removing background:', details);
      res.status(error.response?.status || 500).json({ 
        error: 'Failed to remove background',
        details: details
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
