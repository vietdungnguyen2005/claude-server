import { createInterface } from "node:readline"

interface SelectOption {
  value: string
  label: string
}

export async function selectPrompt(
  message: string,
  options: Array<SelectOption>,
): Promise<string> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  })

  console.log()
  console.log(message)
  for (const [i, option] of options.entries()) {
    console.log(`  ${i + 1}. ${option.label}`)
  }

  return new Promise<string>((resolve) => {
    rl.question(`\nEnter number (1-${options.length}): `, (answer) => {
      rl.close()
      const index = Number.parseInt(answer, 10) - 1
      if (Number.isNaN(index) || index < 0 || index >= options.length) {
        console.log(`Invalid selection, using: ${options[0].label}`)
        resolve(options[0].value)
      } else {
        console.log(`Selected: ${options[index].label}`)
        resolve(options[index].value)
      }
    })
  })
}
