/** A drift of snow resting on the top edge of an object. Stretches to any width. */
export function SnowCap({ className = '', seed = 0 }: { className?: string; seed?: number }) {
  const paths = [
    'M4 26C2 15 12 8 27 9 36 1 58 0 70 6 84-1 108-1 121 6 138 0 160 1 171 8 187 5 197 13 196 26 195 34 186 36 180 30 174 24 166 24 162 31 158 40 147 40 143 31 137 23 122 22 114 27 106 33 95 32 88 27 78 21 66 24 62 34 58 44 46 43 43 33 40 24 28 22 22 29 16 36 5 35 4 26Z',
    'M3 24C2 14 14 7 30 9 44 0 62 2 76 6 96-1 112 2 128 6 148 0 168 3 176 9 190 8 198 16 197 25 195 34 185 34 180 28 170 20 156 22 150 28 142 38 132 36 128 29 120 22 104 22 96 28 90 42 78 42 74 31 68 22 46 21 36 27 28 34 20 36 15 32 9 34 4 31 3 24Z',
  ]
  return (
    <svg aria-hidden className={`snowcap ${className}`} viewBox="0 0 200 44" preserveAspectRatio="none">
      <path d={paths[seed % paths.length]} />
    </svg>
  )
}
