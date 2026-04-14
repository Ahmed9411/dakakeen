import { Router, type Response } from 'express';
import { supabaseAdmin } from '../lib/supabase';

const router = Router();

const FLAG_MAP: Record<string, string> = {
  FR: '🇫🇷', DE: '🇩🇪', GB: '🇬🇧', US: '🇺🇸', CA: '🇨🇦',
  NL: '🇳🇱', SE: '🇸🇪', NO: '🇳🇴', DK: '🇩🇰', BE: '🇧🇪',
  CH: '🇨🇭', AT: '🇦🇹', IT: '🇮🇹', ES: '🇪🇸',
};

// GET /api/cities
router.get('/', async (_req, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .select('city, country, country_code')
      .eq('is_approved', true);

    if (error) throw error;

    if (!data?.length) {
      res.json({ data: [] });
      return;
    }

    const cityMap = new Map<
      string,
      { city: string; country: string; country_code: string; count: number }
    >();

    for (const row of data) {
      const existing = cityMap.get(row.city);
      if (existing) {
        existing.count++;
      } else {
        cityMap.set(row.city, {
          city: row.city,
          country: row.country,
          country_code: row.country_code,
          count: 1,
        });
      }
    }

    const cities = Array.from(cityMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
      .map(c => ({
        city: c.city,
        country: c.country,
        flag: FLAG_MAP[c.country_code] ?? '🏳️',
        count: c.count,
      }));

    res.json({ data: cities });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
