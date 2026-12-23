// Reads the pictures in a forecast file of the KNMI. That is HDF5, of which this knows only what
// those files use: superblock version 0, groups with a symbol table, and data in one deflated block.
// The names come from the specification: https://support.hdfgroup.org/documentation/hdf5/latest/_f_m_t11.html
// A library does the same ten times slower, because it does not use the browser's own inflate.

const SIGNATURE = 0x89_48_44_46
const CONTINUATION = 16
const SYMBOL_TABLE = 17
const DATA_LAYOUT = 8
const CHUNKED = 2

type Message = { type: number; at: number }

class Hdf5 {
  readonly view: DataView
  readonly bytes: Uint8Array<ArrayBuffer>

  constructor(file: ArrayBuffer) {
    this.view = new DataView(file)
    this.bytes = new Uint8Array(file)
    if (this.view.getUint32(0) !== SIGNATURE || this.bytes[8] !== 0)
      throw new Error('this is not an HDF5 file of version 0')
  }

  u16 = (at: number) => this.view.getUint16(at, true)
  u32 = (at: number) => this.view.getUint32(at, true)
  address = (at: number) => Number(this.view.getBigUint64(at, true))
  signature = (at: number) =>
    String.fromCharCode(...this.bytes.subarray(at, at + 4))

  text(at: number) {
    const end = this.bytes.indexOf(0, at)
    return new TextDecoder().decode(this.bytes.subarray(at, end))
  }

  // Everything that the header of a group or a dataset says about it.
  messages(header: number) {
    if (this.bytes[header] !== 1) throw new Error('unknown object header')
    const count = this.u16(header + 2)
    const found: Message[] = []
    const blocks = [{ at: header + 16, size: this.u32(header + 8) }]
    for (const block of blocks) {
      let next = block.at
      while (next + 8 <= block.at + block.size && found.length < count) {
        const message = { type: this.u16(next), at: next + 8 }
        if (message.type === CONTINUATION)
          blocks.push({
            at: this.address(message.at),
            size: this.address(message.at + 8),
          })
        found.push(message)
        next = message.at + this.u16(next + 2)
      }
    }
    return found
  }

  message(header: number, type: number) {
    const found = this.messages(header).find((one) => one.type === type)
    if (!found) throw new Error(`an object without message ${type}`)
    return found.at
  }

  // What is in a group: the name of each, and where its header is.
  children(group: number) {
    const table = this.message(group, SYMBOL_TABLE)
    const names = this.address(this.address(table + 8) + 24)
    const found = new Map<string, number>()
    const walk = (node: number) => {
      const isTree = this.signature(node) === 'TREE'
      const count = this.u16(node + 6)
      for (let i = 0; i < count; i++) {
        if (isTree) {
          walk(this.address(node + 32 + i * 16))
          continue
        }
        const entry = node + 8 + i * 40
        found.set(
          this.text(names + this.address(entry)),
          this.address(entry + 8),
        )
      }
    }
    walk(this.address(table))
    return found
  }

  get root() {
    return this.address(64)
  }

  // The deflated block of a dataset of `rows` by `columns` numbers of two bytes.
  block(dataset: number, rows: number, columns: number) {
    const layout = this.message(dataset, DATA_LAYOUT)
    if (this.bytes[layout] !== 3 || this.bytes[layout + 1] !== CHUNKED)
      throw new Error('unknown data layout')
    const size = [0, 1, 2].map((i) => this.u32(layout + 11 + i * 4))
    const tree = this.address(layout + 3)
    const whole = size[0] === rows && size[1] === columns && size[2] === 2
    if (!whole || this.bytes[tree + 5] !== 0 || this.u16(tree + 6) !== 1)
      throw new Error(`the data is in blocks of ${size}`)
    const key = tree + 24
    const at = this.address(key + 32)
    return this.bytes.subarray(at, at + this.u32(key))
  }
}

async function inflate(block: Uint8Array<ArrayBuffer>) {
  const stream = new Blob([block])
    .stream()
    .pipeThrough(new DecompressionStream('deflate'))
  return new Uint16Array(await new Response(stream).arrayBuffer())
}

// The pictures image1, image2 and so on, each as its numbers row by row.
export function readImages(file: ArrayBuffer, rows: number, columns: number) {
  const hdf5 = new Hdf5(file)
  const groups = hdf5.children(hdf5.root)
  const images: Promise<Uint16Array>[] = []
  for (let i = 1; groups.has(`image${i}`); i++) {
    const data = hdf5.children(groups.get(`image${i}`) ?? 0).get('image_data')
    if (!data) throw new Error(`image${i} has no data`)
    images.push(inflate(hdf5.block(data, rows, columns)))
  }
  return Promise.all(images)
}
