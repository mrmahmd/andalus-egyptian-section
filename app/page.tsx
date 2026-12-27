import ComingSoon from "./coming-soon/coming-soon";

export default function Home() {
  return <ComingSoon basePath={process.env.NEXT_PUBLIC_BASE_PATH ?? ""} />;
}
