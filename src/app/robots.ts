import type { MetadataRoute } from 'next';

export default function robots():MetadataRoute.Robots{
  const base=process.env.APP_ORIGIN||'https://prehall.vercel.app';
  return {
    rules:[
      {
        userAgent:'*',
        allow:['/','/drill'],
        disallow:['/admin','/api/','/attempt/','/results/'],
      },
    ],
    sitemap:`${base}/sitemap.xml`,
  };
}
