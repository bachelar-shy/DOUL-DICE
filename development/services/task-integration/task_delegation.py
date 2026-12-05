"""Scoped service delegation verifier; no live routes or credentials."""
import hashlib
import hmac
import re
import sqlite3
import time
import uuid
import jwt

class DelegationDenied(ValueError):
    pass

class TaskDelegationVerifier:
    def __init__(self, *, public_key, key_id, issuer, audience, realm_issuer, resolve_link, replay_db):
        self.public_key=public_key
        self.key_id=key_id
        self.issuer=issuer
        self.audience=audience
        self.realm_issuer=realm_issuer
        self.resolve_link=resolve_link
        self.replay_db=replay_db
        with sqlite3.connect(replay_db,timeout=5) as db:
            db.execute("CREATE TABLE IF NOT EXISTS delegation_nonces (jti TEXT PRIMARY KEY, expires INTEGER NOT NULL)")
    def verify(self,token,operation,body):
        try:
            if not isinstance(token,str) or len(token)>8192 or not isinstance(body,bytes) or len(body)>65536:
                raise ValueError()
            header=jwt.get_unverified_header(token)
            if header.get('alg')!='RS256' or header.get('typ')!='dice-task-delegation+jwt' or header.get('kid')!=self.key_id or set(header)-{'alg','typ','kid'}:
                raise ValueError()
            c=jwt.decode(token,self.public_key,algorithms=['RS256'],issuer=self.issuer,audience=self.audience,
                options={'require':['iss','aud','sub','iat','nbf','exp','jti','scope','body_sha256','oidc_iss','oidc_sub','task_id','link_revision'],'strict_aud':True},leeway=2)
            if any(type(c[k]) is not int for k in ('iat','nbf','exp','link_revision')) or not 0<c['exp']-c['iat']<=20 or c['nbf']!=c['iat']-1:
                raise ValueError()
            if not isinstance(c['sub'],str) or not re.fullmatch(r'[a-z][a-z0-9_-]{2,39}',c['sub']) or not isinstance(c['oidc_sub'],str) or not c['oidc_sub'] or not isinstance(c['task_id'],str) or not c['task_id'] or c['link_revision']<1:
                raise ValueError()
            nonce=uuid.UUID(c['jti'])
            if str(nonce)!=c['jti'] or nonce.version!=4 or c['scope']!=operation or c['oidc_iss']!=self.realm_issuer:
                raise ValueError()
            if not hmac.compare_digest(c['body_sha256'],hashlib.sha256(body).hexdigest()):
                raise ValueError()
            # Independently verify the approved current realm/subject link.
            # Caller must also load the live Task account and domain authorization.
            link=self.resolve_link(c['oidc_iss'],c['oidc_sub'])
            if not link or link.get('enabled') is not True or link.get('taskEnabled') is not True or link.get('diceId')!=c['sub'] or link.get('taskId')!=c['task_id'] or link.get('revision')!=c['link_revision']:
                raise ValueError()
            with sqlite3.connect(self.replay_db,timeout=5) as db:
                db.execute('BEGIN IMMEDIATE')
                db.execute('DELETE FROM delegation_nonces WHERE expires<?',(int(time.time())-2,))
                db.execute('INSERT INTO delegation_nonces VALUES(?,?)',(c['jti'],c['exp']))
            return link['taskId']
        except (ValueError,TypeError,KeyError,AttributeError,sqlite3.Error,jwt.PyJWTError):
            raise DelegationDenied('Task delegation unavailable') from None
