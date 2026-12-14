import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authenticateRequest, sendApiError } from '../server/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const user = authenticateRequest(req);
    return res.status(200).json({ user });
  } catch (err) {
    return sendApiError(res, err);
  }
}
