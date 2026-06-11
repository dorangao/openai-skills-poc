const [operation, ...rawValues] = process.argv.slice(2);
const values = rawValues.map((value) => Number(value));

if (!operation || values.some((value) => Number.isNaN(value))) {
  console.error("Usage: node scripts/calculate.mjs <add|multiply|triangle-area> <numbers...>");
  process.exit(2);
}

let result;

switch (operation) {
  case "add":
    result = values.reduce((sum, value) => sum + value, 0);
    break;
  case "multiply":
    result = values.reduce((product, value) => product * value, 1);
    break;
  case "triangle-area":
    if (values.length !== 2) {
      console.error("triangle-area requires base and height");
      process.exit(2);
    }
    result = (values[0] * values[1]) / 2;
    break;
  default:
    console.error(`Unsupported operation: ${operation}`);
    process.exit(2);
}

console.log(JSON.stringify({ operation, inputs: values, result }));

