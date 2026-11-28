

import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { marshall } from "@aws-sdk/util-dynamodb";
import { readProblems } from "./validate.mjs";

const TABLE = "student-focus-problems";

const problems = await readProblems(new URL("./data/problems.json", import.meta.url));
const client = new DynamoDBClient({
  region: process.env.AWS_REGION || "us-east-1"
});

for (const problem of problems) {
  await client.send(
    new PutItemCommand({
      TableName: TABLE,
      Item: marshall(problem, { removeUndefinedValues: true })
    })
  );
  console.log(`saved ${problem.problemId}`);
}
console.log(`${problems.length} problems saved to ${TABLE}`);
