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
  title:'Prehall · Before the exam hall',
  description:'Focused 250-question timed nursing council CBT practice with full clinical rationales and offline support.',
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
    title:'Prehall · Before the exam hall',
    description:'Focused 250-question timed nursing council CBT practice with full clinical rationales and offline support.',
    siteName:'Prehall',
    type:'website',
  },
  robots:{index:false,follow:false},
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
