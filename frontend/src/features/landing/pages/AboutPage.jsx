import { useAppName } from "@/hooks/useBranding";
import ContentPage from "../components/ContentPage";

export default function AboutPage() {
  const appName = useAppName();

  return (
    <ContentPage
      title={`About ${appName}`}
      subtitle="School management for Jigjiga and the Somali Region."
    >
      <p>
        {appName} helps private primary and secondary schools manage students,
        parents, staff, fees, attendance, grades and report cards in one system.
      </p>
      <p>
        It is made for the way schools here work: on phones, on slow
        connections, in Somali and English, with parents reached through
        WhatsApp.
      </p>
    </ContentPage>
  );
}
