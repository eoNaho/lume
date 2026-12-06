FROM python:3.11-slim

RUN pip install --no-cache-dir 'piper-tts[http]==1.3.0'
WORKDIR /data
ENV PIPER_VOICE=pt_BR-faber-medium
CMD ["sh", "-c", "python -m piper.download_voices --data-dir /data \"$PIPER_VOICE\" && exec python -m piper.http_server --host 0.0.0.0 --port 5000 --data-dir /data -m \"$PIPER_VOICE\""]
