import "./globals.css";

export const metadata = {
  title: "Tableau de bord de vie",
  description: "Tâches, habitudes, objectifs, agenda et évolution, au même endroit.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
