#!/bin/bash
set -euo pipefail

imageName="globalthings-pdf-image"
queueName="globalthings-html-to-pdf"
functionName="globalthings-html-to-pdf"
region="sa-east-1"
accountId="196191449462"
profile="luan"
architecture="x86_64"   # use "arm64" se quiser ARM
platform="linux/amd64"  # troque para linux/arm64 se usar arm64

roleArn="arn:aws:iam::${accountId}:role/aaa-sa-east-1-lambda-role"
image="${accountId}.dkr.ecr.${region}.amazonaws.com/${imageName}:latest"

echo "📦 Imagem: $imageName"
echo "🌎 Região: $region"
echo "👤 Profile: $profile"
echo "🧱 Plataforma: $platform"

# (0) Login no ECR
aws ecr get-login-password --region "$region" --profile "$profile" \
  | docker login --username AWS --password-stdin "${accountId}.dkr.ecr.${region}.amazonaws.com"

echo "✅ ECR: login realizado"

# (1) Criar repositório no ECR
if aws ecr describe-repositories \
  --repository-names "$imageName" \
  --region "$region" \
  --profile "$profile" > /dev/null 2>&1; then
  echo "✅ ECR: repositório '$imageName' já existe"
else
  aws ecr create-repository \
    --repository-name "$imageName" \
    --region "$region" \
    --profile "$profile" > /dev/null
  echo "✅ ECR: repositório '$imageName' criado"
fi

# (2) Build, tag e push
docker buildx build \
  --platform "$platform" \
  --provenance=false \
  -f ./Dockerfile \
  -t "$imageName:latest" \
  --load \
  .

docker tag "$imageName:latest" "$image"
docker push "$image"

echo "✅ Imagem: publicada no ECR"

# (3) Criar ou atualizar Lambda
if aws lambda get-function \
  --function-name "$functionName" \
  --region "$region" \
  --profile "$profile" > /dev/null 2>&1; then

  aws lambda update-function-code \
    --function-name "$functionName" \
    --image-uri "$image" \
    --region "$region" \
    --profile "$profile" > /dev/null

  aws lambda wait function-updated \
    --function-name "$functionName" \
    --region "$region" \
    --profile "$profile"

  aws lambda update-function-configuration \
    --function-name "$functionName" \
    --timeout 120 \
    --memory-size 1024 \
    --region "$region" \
    --profile "$profile" > /dev/null

  aws lambda wait function-updated \
    --function-name "$functionName" \
    --region "$region" \
    --profile "$profile"

  echo "✅ Lambda: $functionName (atualizada)"
else
  aws lambda create-function \
    --function-name "$functionName" \
    --package-type Image \
    --code ImageUri="$image" \
    --timeout 120 \
    --memory-size 1024 \
    --architectures "$architecture" \
    --role "$roleArn" \
    --region "$region" \
    --profile "$profile" > /dev/null

  aws lambda wait function-active \
    --function-name "$functionName" \
    --region "$region" \
    --profile "$profile"

  echo "✅ Lambda: $functionName (criada)"
fi

# (4) Reserved concurrency
aws lambda put-function-concurrency \
  --function-name "$functionName" \
  --reserved-concurrent-executions 1 \
  --region "$region" \
  --profile "$profile" > /dev/null

echo "✅ Lambda: reserved concurrency = 1"

# (5) Criar fila SQS
if aws sqs get-queue-url \
  --queue-name "$queueName" \
  --region "$region" \
  --profile "$profile" > /dev/null 2>&1; then
  echo "✅ SQS: fila '$queueName' já existe"

  QUEUE_URL=$(aws sqs get-queue-url \
    --queue-name "$queueName" \
    --region "$region" \
    --query 'QueueUrl' \
    --output text \
    --profile "$profile")

  aws sqs set-queue-attributes \
    --queue-url "$QUEUE_URL" \
    --attributes VisibilityTimeout=120 \
    --region "$region" \
    --profile "$profile" > /dev/null

  echo "✅ SQS: visibility timeout = 120"
else
  aws sqs create-queue \
    --queue-name "$queueName" \
    --attributes VisibilityTimeout=120 \
    --region "$region" \
    --profile "$profile" > /dev/null
  echo "✅ SQS: fila '$queueName' criada"
fi

QUEUE_URL=$(aws sqs get-queue-url \
  --queue-name "$queueName" \
  --region "$region" \
  --query 'QueueUrl' \
  --output text \
  --profile "$profile")

QUEUE_ARN=$(aws sqs get-queue-attributes \
  --queue-url "$QUEUE_URL" \
  --attribute-name QueueArn \
  --region "$region" \
  --query 'Attributes.QueueArn' \
  --output text \
  --profile "$profile")

# (6) Permissão SQS -> Lambda
set +e
ADD_PERMISSION_OUTPUT=$(aws lambda add-permission \
  --function-name "$functionName" \
  --statement-id sqs-trigger \
  --action "lambda:InvokeFunction" \
  --principal sqs.amazonaws.com \
  --source-arn "$QUEUE_ARN" \
  --region "$region" \
  --profile "$profile" 2>&1)
ADD_PERMISSION_EXIT=$?
set -e

if [ $ADD_PERMISSION_EXIT -eq 0 ]; then
  echo "✅ Lambda: permissão sqs-trigger adicionada"
elif echo "$ADD_PERMISSION_OUTPUT" | grep -q "The statement id (sqs-trigger) provided already exists"; then
  echo "✅ Lambda: permissão sqs-trigger já existe"
else
  echo "$ADD_PERMISSION_OUTPUT"
  exit 1
fi

# (7) Event source mapping
if ! aws lambda list-event-source-mappings \
  --function-name "$functionName" \
  --region "$region" \
  --profile "$profile" \
  --query "EventSourceMappings[?EventSourceArn=='$QUEUE_ARN'].UUID" \
  --output text | grep -q .; then

  aws lambda create-event-source-mapping \
    --function-name "$functionName" \
    --batch-size 1 \
    --maximum-batching-window-in-seconds 0 \
    --event-source-arn "$QUEUE_ARN" \
    --region "$region" \
    --profile "$profile" > /dev/null

  echo "✅ Lambda: event source mapping criado"
else
  echo "✅ Lambda: event source mapping já existe"
fi

echo "🎯 Imagem: $image"
echo "🎯 Fila ARN: $QUEUE_ARN"
echo "🏁 Implantação concluída!"