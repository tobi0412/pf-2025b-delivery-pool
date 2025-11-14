package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Business;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class BusinessJpaDao {

    @PersistenceContext
    private EntityManager em;

    public Optional<Business> findById(long id){
        return Optional.ofNullable(em.find(Business.class, id));
    }

    public void create(Business business){
        em.persist(business);
    }


    public void modify(Business business, String name, String email, String phone, String address){
        business.setName(name);
        business.setAddress(address);
        business.setEmail(email);
        business.setPhone(phone);
    }

    public List<Business> getAll(int offset, int limit){
        Query nativeQuery = em.createNativeQuery("""
            SELECT b.id FROM businesses b
        """);

        TypedQuery<Business> query = em.createQuery("SELECT b FROM Business b WHERE b.id IN :idList ORDER BY b.id ASC", Business.class);

        return DaoUtils.paginatedQuery(em, nativeQuery, query, offset, limit);
    }

}
