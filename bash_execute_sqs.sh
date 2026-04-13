#!/bin/bash

# Arquivo temporário para o corpo da requisição
TMP_BODY="body_$(date +%s).json"

# Gera o JSON com 100 registros
echo '{
  "Records": [' > $TMP_BODY

for i in $(seq 1 100); do
  cat >> $TMP_BODY <<EOF
    {
      "messageId": "id-$i",
      "receiptHandle": "handle-$i",
      "body": "{\"event\":\"process\",\"id\":$i}",
      "attributes": {
        "ApproximateReceiveCount": "1",
        "SentTimestamp": "1620000000000",
        "SenderId": "AWSInternal",
        "ApproximateFirstReceiveTimestamp": "1620000000001"
      },
      "messageAttributes": {},
      "md5OfBody": "fakeMd5",
      "eventSource": "aws:sqs",
      "eventSourceARN": "arn:aws:sqs:us-east-1:123456789012:queue-name",
      "awsRegion": "us-east-1"
    }$( [ "$i" -lt 100 ] && echo "," )
EOF
done

echo '  ]
}' >> $TMP_BODY

# Executa o curl
curl -X POST http://localhost:9001 \
  -H "Content-Type: application/json" \
  --data @"$TMP_BODY"

# Limpa o arquivo temporário
rm "$TMP_BODY"
