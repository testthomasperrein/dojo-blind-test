import { mkdir, readFile, writeFile } from "fs/promises";

const openapi = JSON.parse(
  await readFile(new URL("../openapi.json", import.meta.url), "utf-8")
);

const targetDirectory = "src/lib/spotify/model";

async function generateSpotifyClient() {
  console.log("\nLaunched generate-spotify-client script");
  console.log('Generating Spotify client from OpenApi spec file...\n')
  await mkdir(targetDirectory, { recursive: true }); // Generate target directory

  const schemas = openapi.components.schemas;
  const typesToGenerate = Object.keys(schemas);

  for (const typeName of typesToGenerate) {
    const typeSchema = schemas[typeName];
    generateType(typeName, typeSchema);
  }
}

function generateType(typeName, typeSchema) {  
  console.log(`Generating type ${typeName}...`);

  const generatedCode = getGeneratedCode(typeName, typeSchema);

  writeFile(`${targetDirectory}/${typeName}.ts`, generatedCode);
}

function getGeneratedCode(typeName, typeSchema) {
  const { generatedType, imports } = getGeneratedType(typeSchema);

  const importToAdd = [...imports]
    .map((name) => `import type { ${name} } from "./${name}";`)
    .join("\n");

  return `
${importToAdd}

export type ${typeName} = ${generatedType};
`;
}


function getGeneratedType(typeSchema) {
  const imports = new Set();

  function generate(schema) {
    if (!schema) return "unknown";

    const types = [];

    // $ref
    if (schema.$ref) {
      const typeName = schema.$ref.split("/").pop();
      imports.add(typeName);
      types.push(typeName);
    }

    // Composition : allOf, oneOf, anyOf
    if (schema.allOf) {
      types.push(
        schema.allOf
          .map((item) => `(${generate(item)})`)
          .join(" & ")
      );
    }

    if (schema.oneOf) {
      types.push(
        schema.oneOf
          .map((item) => `(${generate(item)})`)
          .join(" | ")
      );
    }

    if (schema.anyOf) {
      types.push(
        schema.anyOf
          .map((item) => `(${generate(item)})`)
          .join(" | ")
      );
    }

    // Enum
    if (schema.enum) {
      return schema.enum
          .map((value) => JSON.stringify(value))
          .join(" | ");
    }

    // Types primitifs et objets
    switch (schema.type) {
      case "number":
      case "integer":
        types.push("number");
        break;

      case "string":
        types.push("string");
        break;

      case "boolean":
        types.push("boolean");
        break;

      case "array":
        types.push(`(${generate(schema.items)})[]`);
        break;

      case "object": {
        const requiredFields = schema.required ?? [];
        const properties = schema.properties ?? {};

        const fields = Object.entries(properties).map(
          ([key, value]) => {
            const isRequired = requiredFields.includes(key);

            return `  ${key}${isRequired ? "" : "?"}: ${generate(value)};`;
          }
        );

        if (fields.length > 0) {
          types.push(`{\n${fields.join("\n")}\n}`);
        } 

        break;
      }
    }

    // Si plusieurs éléments sont présents, ils sont combinés par intersection.
    return types.length > 0
      ? types.map((type) => `(${type})`).join(" & ")
      : "unknown";
  }

  return {
    generatedType: generate(typeSchema),
    imports,
  };
}


generateSpotifyClient();