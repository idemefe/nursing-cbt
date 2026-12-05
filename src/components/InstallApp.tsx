'use client';
import { useEffect,useRef,useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt:()=>Promise<void>;
  userChoice:Promise<{outcome:'accepted'|'dismissed'}>;
}

export default function InstallApp(){
  const [promptEvent,setPromptEvent]=useState<BeforeInstallPromptEvent|null>(null);
  const [ios,setIos]=useState(false);
  const [installed,setInstalled]=useState(true);
  const dialog=useRef<HTMLDialogElement>(null);

  useEffect(()=>{
    const standalone=window.matchMedia('(display-mode: standalone)').matches
      ||(window.navigator as Navigator&{standalone?:boolean}).standalone===true;
    setInstalled(standalone);
    if(standalone)return;

    const ua=window.navigator.userAgent;
    const isIos=/iPad|iPhone|iPod/.test(ua)&&!(window as Window&{MSStream?:unknown}).MSStream;
    setIos(isIos);

    const onPrompt=(e:Event)=>{
      e.preventDefault();
      setPromptEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled=()=>{
      setInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener('beforeinstallprompt',onPrompt);
    window.addEventListener('appinstalled',onInstalled);
    return()=>{
      window.removeEventListener('beforeinstallprompt',onPrompt);
      window.removeEventListener('appinstalled',onInstalled);
    };
  },[]);

  if(installed||(!promptEvent&&!ios))return null;

  async function install(){
    if(promptEvent){
      await promptEvent.prompt();
      const res=await promptEvent.userChoice;
      if(res.outcome==='accepted')setInstalled(true);
      setPromptEvent(null);
    }else if(ios){
      dialog.current?.showModal();
    }
  }

  return (
    <>
      <button type="button" className="footer-feedback" onClick={()=>void install()}>
        Install app
      </button>
      <dialog ref={dialog} className="start-dialog">
        <p className="eyebrow">INSTALL PREHALL</p>
        <h2>Add to Home Screen</h2>
        <p>Run Prehall full-screen like a native app right from your iPhone or iPad home screen:</p>
        <ol className="install-steps">
          <li>Tap the <strong>Share</strong> icon in Safari’s bottom bar.</li>
          <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
          <li>Tap <strong>Add</strong> in the top right.</li>
        </ol>
        <div className="dialog-actions">
          <button type="button" className="button primary" onClick={()=>dialog.current?.close()}>Got it</button>
        </div>
      </dialog>
    </>
  );
}
