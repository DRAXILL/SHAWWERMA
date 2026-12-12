import { validate, parse } from '@tma.js/init-data-node';

export function verifyTelegramInitData(initData: string) {
  const botToken = process.env.BOT_TOKEN;
  if (!botToken) {
    throw new Error('BOT_TOKEN is not configured');
  }
  if (!initData) {
    throw new Error('Missing initData');
  }

  validate(initData, botToken, { expiresIn: 86400 });

  const parsed = parse(initData);
  if (!parsed.user?.id) {
    throw new Error('User is missing in initData');
  }

  return parsed.user;
}