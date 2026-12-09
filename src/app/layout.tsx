import type { Metadata,Viewport } from 'next';
import { Inter,JetBrains_Mono } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import OfflineSupport from '@/components/OfflineSupport';
import './globals.css';

const inter=Inter({
  subsets:['latin'],
  weight:['400','500','600','700'],
  variable:'--font-sans',
  display:'swap',
});

const jetbrainsMono=JetBrains_Mono({
  subsets:['latin'],
  weight:['400','500','600'],
  variable:'--font-mono',
  display:'swap',
});

export const metadata:Metadata={
  metadataBase:new URL('https://prehall.vercel.app'),
  title:'Prehall · Nursing Council Mock Exams & Course Drills',
  description:'Focused 250-question timed NMCN & nursing council CBT mock exams and instant-rationale course drills across 16 official nursing courses.',
  applicationName:'Prehall',
  appleWebApp:{
    capable:true,
    statusBarStyle:'black-translucent',
    title:'Prehall',
  },
  icons:{
    icon:[
      {url:'/icon-192.png',sizes:'192x192',type:'image/png'},
      {url:'/icon-512.png',sizes:'512x512',type:'image/png'},
    ],
    apple:[{url:'/apple-touch-icon.png',sizes:'180x180',type:'image/png'}],
  },
  openGraph:{
    title:'Prehall · Nursing Council Mock Exams & Course Drills',
    description:'42 full 250-question timed nursing council mocks and 16-course instant-rationale drills. Fast, offline-ready, mobile-first.',
    siteName:'Prehall',
    type:'website',
  },
  robots:{index:true,follow:true},
};

export const viewport:Viewport={
  width:'device-width',
  initialScale:1,
  themeColor:[
    {media:'(prefers-color-scheme: light)',color:'#ffffff'},
    {media:'(prefers-color-scheme: dark)',color:'#09090b'},
  ],
};

const themeScript=`(function(){try{var t=localStorage.getItem('prehall_theme')||localStorage.getItem('kliniq_theme');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;}else if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.dataset.theme='dark';}}catch(e){}})();`;

export default function RootLayout({children}:{children:React.ReactNode}){
  return (
    <html lang="en-GB" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{__html:themeScript}}/>
      </head>
      <body>
        <OfflineSupport/>
        {children}
        <Analytics/>
      </body>
    </html>
  );
}
