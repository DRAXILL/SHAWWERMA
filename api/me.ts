import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authenticateRequest, sendApiError } from '../server/auth.js';
import { ensureUserProfile, saveUserProfilePatch } from '../server/users.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const user = authenticateRequest(req);
    const profile = await ensureUserProfile(user);

    if (req.method === 'GET') {
      return res.status(200).json({ user, profile });
    }

    if (req.method === 'PATCH') {
      const updatedProfile = await saveUserProfilePatch(profile.id, profile, {
        fullName: req.body?.fullName ?? req.body?.full_name,
        phone: req.body?.phone,
        deliveryStreet: req.body?.deliveryStreet ?? req.body?.delivery_street,
        deliveryHouse: req.body?.deliveryHouse ?? req.body?.delivery_house,
        deliveryApartment: req.body?.deliveryApartment ?? req.body?.delivery_apartment,
        deliveryComment: req.body?.deliveryComment ?? req.body?.delivery_comment,
        lastFulfillmentType: req.body?.lastFulfillmentType ?? req.body?.last_fulfillment_type,
        lastPickupPoint: req.body?.lastPickupPoint ?? req.body?.last_pickup_point,
      });
      return res.status(200).json({ user, profile: updatedProfile });
    }

    res.setHeader('Allow', 'GET, PATCH');
    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    return sendApiError(res, err);
  }
}
