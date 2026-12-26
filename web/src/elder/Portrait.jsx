export default function Portrait({ patient }) {
  const bun = patient.gender === '女'
  return (
    <svg className="portrait" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="#ffead3" />
      {bun && <circle cx="32" cy="13" r="11" fill="#a3a7b2" />}
      <path d="M12 57q20 14 40 0c-2-15-38-15-40 0" fill={bun ? '#f18577' : '#648fd2'} />
      <ellipse cx="32" cy="31" rx="21" ry="20" fill="#858997" />
      <path d="M15 30Q28 28 32 17Q38 28 49 29V35A17 16 0 0 1 15 35Z" fill="#ffd2ae" />
      <g fill="none" stroke="#614747" strokeWidth="1.6">
        <circle cx="24" cy="35" r="6" /><circle cx="40" cy="35" r="6" />
        <path d="M30 35h4m-6 8q4 4 8 0" />
      </g>
      <circle cx="24" cy="35" r="1.7" /><circle cx="40" cy="35" r="1.7" />
    </svg>
  )
}
