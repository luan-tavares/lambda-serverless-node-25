#!/bin/bash
set -e

imageName="lambda-node-runtime"
queueName="lambda"
functionName="lambda-queue"
region="sa-east-1"
accountId="196191449462"
roleArn="arn:aws:iam::${accountId}:role/aaa-sa-east-1-lambda-role"
image="${accountId}.dkr.ecr.${region}.amazonaws.com/${imageName}:latest"

echo "📦 Imagem: $imageName"

# (1) Criar repositório no ECR
if aws ecr describe-repositories --repository-names "$imageName" --profile luan > /dev/null 2>&1; then
  echo "✅ ECR: repositório '$imageName' já existe"
else
  aws ecr create-repository --repository-name "$imageName" --profile luan > /dev/null
  echo "✅ ECR: repositório '$imageName' criado"
fi

# (2) Build, tag e push
docker build -f ./Dockerfile -t "$imageName:latest" .
docker tag "$imageName:latest" "$image"
docker push "$image"
echo "✅ Imagem: publicada no ECR"

# (3) Criar ou atualizar Lambda
if aws lambda get-function --function-name "$functionName" --profile luan > /dev/null 2>&1; then
  aws lambda update-function-code \
      --function-name "$functionName" \
      --image-uri "$image" \
      --profile luan > /dev/null
  echo "✅ Lambda: $functionName (atualizada)"
else
  aws lambda create-function \
      --function-name "$functionName" \
      --package-type Image \
      --code ImageUri="$image" \
      --timeout 60 \
      --memory-size 256 \
      --role "$roleArn" \
      --profile luan > /dev/null
  echo "✅ Lambda: $functionName (criada)"
fi

# (4) Reserved concurrency
aws lambda put-function-concurrency \
    --function-name "$functionName" \
    --reserved-concurrent-executions 1 \
    --profile luan > /dev/null
echo "✅ Lambda: reserved concurrency = 1"

# (5) Criar fila SQS
if aws sqs get-queue-url --queue-name "$queueName" --profile luan > /dev/null 2>&1; then
  echo "✅ SQS: fila '$queueName' já existe"
else
  aws sqs create-queue --queue-name "$queueName" --profile luan > /dev/null
  echo "✅ SQS: fila '$queueName' criada"
fi

QUEUE_URL=$(aws sqs get-queue-url --queue-name "$queueName" --query 'QueueUrl' --output text --profile luan)
QUEUE_ARN=$(aws sqs get-queue-attributes --queue-url "$QUEUE_URL" --attribute-name QueueArn --query 'Attributes.QueueArn' --output text --profile luan)

# (6) Permissão SQS -> Lambda (checa via JSON local atualizado)
aws lambda get-policy \
  --function-name "$functionName" \
  --profile luan \
  --output json > sqs_trigger_lambda.json 2>/dev/null || echo '{}' > sqs_trigger_lambda.json

if grep -q '"Sid": "sqs-trigger"' sqs_trigger_lambda.json; then
  echo "✅ Lambda: permissão sqs-trigger já existe"
else
  aws lambda add-permission \
    --function-name "$functionName" \
    --statement-id sqs-trigger \
    --action "lambda:InvokeFunction" \
    --principal sqs.amazonaws.com \
    --source-arn "$QUEUE_ARN" \
    --profile luan > /dev/null
  echo "✅ Lambda: permissão sqs-trigger adicionada"
fi


# (7) Event source mapping (só se não existir)
if ! aws lambda list-event-source-mappings --function-name "$functionName" --profile luan | grep -q "$QUEUE_ARN"; then
  aws lambda create-event-source-mapping \
      --function-name "$functionName" \
      --batch-size 10 \
      --event-source-arn "$QUEUE_ARN" \
      --profile luan > /dev/null
  echo "✅ Lambda: event source mapping criado"
else
  echo "✅ Lambda: event source mapping já existe"
fi

echo "🎯 Fila ARN: $QUEUE_ARN"
echo "🏁 Implantação concluída!"
