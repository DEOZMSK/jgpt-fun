import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@descope/nextjs-sdk";
import { authProjectId } from "../lib/lab-auth";
import { SessionKeeper } from "./components/SessionKeeper";
import { SiteLocaleProvider } from "./components/SiteLocaleProvider";
import "./globals.css";
export const metadata: Metadata = {metadataBase:new URL("https://jgpt-fun.vercel.app"),title:"JyotishGPT",description:"Personal Jyotish readings",manifest:"/manifest.webmanifest",robots:{index:false,follow:true}};
export const viewport: Viewport = {width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#000000"};
export default function RootLayout({children}:{children:React.ReactNode}) {
 const projectId = authProjectId();
 const content = <SiteLocaleProvider locale="en">{children}</SiteLocaleProvider>;
 return <html lang="en"><body>{projectId
   ? <AuthProvider projectId={projectId}><SessionKeeper />{content}</AuthProvider>
   : content}</body></html>;
}
