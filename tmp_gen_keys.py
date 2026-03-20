from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ed25519
import base64

# Generate a private key for use with the Ed25519 algorithm.
private_key = ed25519.Ed25519PrivateKey.generate()

# Extract the public key from the private key.
public_key = private_key.public_key()

# Serialize the keys to PEM format.
private_pem = private_key.private_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PrivateFormat.PKCS8,
    encryption_algorithm=serialization.NoEncryption()
).decode('utf-8')

public_pem = public_key.public_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PublicFormat.SubjectPublicKeyInfo
).decode('utf-8')

print('---PUBLIC_KEY_START---')
print(public_pem)
print('---PUBLIC_KEY_END---')
print('---PRIVATE_KEY_START---')
print(private_pem)
print('---PRIVATE_KEY_END---')
