import Image from "next/image";
import { stateArt } from "@/lib/stateArt";

const sizes = {
  plea: "(max-width: 900px) 100vw, 560px",
  file: "(max-width: 720px) 100vw, 720px",
  thumb: "56px",
  stamp: "(max-width: 420px) 28vw, 130px",
};

export default function StateArt({ id, variant }: { id: string; variant: keyof typeof sizes }) {
  return <span className={`state-art state-art-${variant}`}>
    <Image {...stateArt(id)} fill sizes={sizes[variant]} loading="lazy" />
  </span>;
}
