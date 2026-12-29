// Original line work. Keep decorative images out of the reading order.
export function Emblem() {
  return (
    <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="0" width="40" height="40" rx="13" fill="#1a4b3a" />
      <path d="M19 32Q18 23 10 22L6 21V10Q21 11 20 24Q18 8 33 7V19Q22 20 21 32Z" fill="#bdf4bb" />
      <path d="M20 32Q21 22 34 22L33 29Q27 28 20 32" fill="#f8d580" />
    </svg>
  );
}
export function Garden() {
  return (
    <svg class="garden" viewBox="0 0 450 275" aria-hidden="true">
      <ellipse cx="226" cy="249" rx="190" ry="13" fill="#cbdcc5" />
      <circle cx="229" cy="135" r="114" fill="#eef5d9" />
      <g stroke="#184837" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="344" cy="63" r="27" fill="#ffd775" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} transform={`rotate(${30 * i} 344 63)`} d="M344 28v-7" />
        ))}
        <path d="M57 200Q59 162 36 145Q79 141 88 191L80 102Q142 137 133 207Z" fill="#7ab495" />
        <path fill="none" d="M52 160L83 201M96 139l21 59" />
        <path
          d="M328 222Q328 126 389 110Q383 164 352 186Q380 152 429 168Q404 213 357 225Z"
          fill="#84c49d"
        />
        <path fill="none" d="M342 200l34-66M351 211l52-35" />
        <path
          d="M27 217L181 186L221 205L362 177L418 215L417 231L240 259Q217 267 198 257L27 233Z"
          fill="#20543f"
        />
        <path
          d="M33 207L173 180L219 210L368 173L405 222L238 251Q219 258 200 246L33 225Z"
          fill="#f1cd83"
        />
        <path
          d="M47 193Q115 154 173 162L226 225Q245 197 340 161L397 214Q266 220 226 248Q168 212 42 214Z"
          fill="#fff7db"
        />
        <path
          d="M55 195Q156 181 222 231Q229 194 339 162L375 201Q257 207 224 243Q155 210 49 205Z"
          fill="#fffdf4"
        />
        <path
          d="M67 184Q160 160 216 215Q244 167 328 150L361 193Q274 196 224 239Q154 197 61 197Z"
          fill="#fffef5"
        />
        <path
          d="M94 184Q141 176 186 201M113 191Q155 191 180 205M263 197L319 175M268 202L331 181"
          strokeWidth="1.7"
          fill="none"
        />
        <path d="M277 229L296 225L318 255L303 252L298 262Z" fill="#ec9670" />
        <path d="M216 215Q199 146 229 86" strokeWidth="6" stroke="#2c6e50" fill="none" />
        <path d="M209 169Q168 178 142 132Q125 105 121 102Q196 95 209 169Z" fill="#479469" />
        <path d="M212 181Q232 130 308 117Q290 191 212 181Z" fill="#a7da8d" />
        <path d="M219 122Q164 102 184 35Q239 65 219 122Z" fill="#a3d786" />
        <path d="M221 123Q220 55 278 38Q287 92 221 123Z" fill="#2f855f" />
        <path d="M214 171Q194 141 150 119M213 181Q241 152 285 134M218 120L194 63" fill="none" />
        <path d="M230 103L263 61M204 160L171 133" stroke="#f1f1cd" strokeWidth="2" fill="none" />
        <path
          d="M78 36Q82 54 96 57Q80 61 78 77Q73 61 60 57Q75 53 78 36ZM139 48Q140 57 148 59Q140 62 139 70Q137 62 129 59Q136 57 139 48Z"
          fill="#ffe093"
        />
        <path d="M27 100q10-11 20 0q6-13 19-8M294 92q8-6 13 2q3-7 13-5" fill="none" />
      </g>
    </svg>
  );
}
