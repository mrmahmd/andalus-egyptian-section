const a = "M947 42L1038 152Q1072 198 1050 250L1008 257Q990 256 978 241L914 159Q900 138 909 116L937 46Q941 38 947 42Z";
const b = "M1172 132L1010 155Q978 163 966 188L956 213L978 241Q990 257 1008 257L1117 241Q1140 236 1150 212L1178 143Q1181 132 1172 132Z";
const both = "M1010 155L1038 152Q1072 198 1050 250L1008 257Q990 257 978 241L956 213L966 188Q978 163 1010 155Z";

/** The school star. `lit` (0–8) fades the remaining pairs; `mono` draws it in one colour. */
export default function Star({ className, lit = 8, mono }: { className?: string; lit?: number; mono?: string }) {
  return <svg className={className} viewBox="450 34 900 900" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => {
    const [first, second, overlap] = index % 2 === 0 ? ["#07A8D0", "#1063B1", "#123885"] : ["#E26263", "#9A4997", "#46237F"];
    return <g key={index} transform={`rotate(${index * 45} 900 484)`} opacity={index < lit ? 1 : 0.22}>
      <path d={a} fill={mono ?? first} /><path d={b} fill={mono ?? second} />{!mono && <path d={both} fill={overlap} />}
    </g>;
  })}</svg>;
}
