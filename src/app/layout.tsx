import type { Metadata,Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import OfflineSupport from '@/components/OfflineSupport';
import './globals.css';

const jakarta=Plus_Jakarta_Sans({
  subsets:['latin'],
  weight:['400','500','600','700','800'],
  variable:'--font-sans',
  display:'swap',
});

export const metadata:Metadata={
  title:'KlinIQ · Clinical & Nursing Licensing CBT',
  description:'Master your nursing council exams with realistic 250-question timed CBTs, instant clinical rationales, and offline-ready mobile practice.',
  openGraph:{
    title:'KlinIQ · Master Your Nursing Licensing Exams',
    description:'Full 250-question timed mock CBTs, instant clinical rationales, and offline-ready mobile practice.',
    siteName:'KlinIQ',
    type:'website',
  },
  robots:{index:false,follow:false},
};

export const viewport:Viewport={
  width:'device-width',
  initialScale:1,
  themeColor:[
    {media:'(prefers-color-scheme: light)',color:'#0f766e'},
    {media:'(prefers-color-scheme: dark)',color:'#0b1120'},
  ],
};

const themeScript=`(function(){try{var t=localStorage.getItem('kliniq_theme');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;}else if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.dataset.theme='dark';}}catch(e){}})();`;

export default function RootLayout({children}:{children:React.ReactNode}){
  return (
    <html lang="en-GB" className={jakarta.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{__html:themeScript}}/>
      </head>
      <body>
        <OfflineSupport/>
        {children}
      </body>
    </html>
  );
}
