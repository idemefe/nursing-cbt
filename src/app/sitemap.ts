import type { MetadataRoute } from 'next';

export default function sitemap():MetadataRoute.Sitemap{
  const base=process.env.APP_ORIGIN||'https://prehall.vercel.app';
  const now=new Date();
  return [
    {url:`${base}/`,lastModified:now,changeFrequency:'weekly',priority:1},
    {url:`${base}/drill`,lastModified:now,changeFrequency:'weekly',priority:0.9},
  ];
}
